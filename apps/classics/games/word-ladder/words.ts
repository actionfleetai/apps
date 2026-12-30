// All words of one length as a net: each is tied to those that differ from it
// in one letter. Whatever is the shortest way is read off this net.
import { commonness, shortDictionary, type Level, type WordNode } from '../../kit/words/index.ts';

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

export interface Net {
  words: string[];
  place: Map<string, number>;
  /** For each word, those one letter away. */
  next: number[][];
  /** How common each word is: 1 to 3, or 0 for a rare one. */
  level: (Level | 0)[];
}

const nets = new Map<number, Net>();

export function netOf(length: number): Net {
  const made = nets.get(length);
  if (made) return made;
  const all = shortDictionary();
  const words: string[] = [];
  const walk = (node: WordNode, word: string): void => {
    if (word.length === length) {
      if (all.ends(node)) words.push(word);
      return;
    }
    const can = all.letters(node);
    for (let n = 0; n < 26; n++) if (can & (1 << n)) walk(all.next(node, n), word + LETTERS[n]);
  };
  walk(all.root, '');
  // Words that are the same but for one place meet under the same key.
  const alike = new Map<string, number[]>();
  const keys = (word: string) => Array.from({ length }, (_, at) => `${word.slice(0, at)}_${word.slice(at + 1)}`);
  words.forEach((word, n) => {
    for (const key of keys(word)) {
      const list = alike.get(key);
      if (list) list.push(n);
      else alike.set(key, [n]);
    }
  });
  const net = {
    words,
    place: new Map(words.map((word, n) => [word, n])),
    next: words.map((word, n) => keys(word).flatMap((key) => alike.get(key)!.filter((other) => other !== n))),
    level: words.map(commonness),
  };
  nets.set(length, net);
  return net;
}

/** How many steps each word is from this one; -1 where no way leads. `may` leaves words out. */
export function stepsFrom(net: Net, from: number, may?: (n: number) => boolean): Int16Array {
  const steps = new Int16Array(net.words.length).fill(-1);
  steps[from] = 0;
  const queue = [from];
  for (let k = 0; k < queue.length; k++) {
    const at = queue[k]!;
    for (const n of net.next[at]!) {
      if (steps[n]! >= 0 || (may && !may(n))) continue;
      steps[n] = steps[at]! + 1;
      queue.push(n);
    }
  }
  return steps;
}

/** The fewest steps between two words, by any words at all. */
export const stepsBetween = (a: string, b: string): number => {
  const net = netOf(a.length);
  return stepsFrom(net, net.place.get(b)!)[net.place.get(a)!]!;
};

/** In how many places two words differ. */
export const differ = (a: string, b: string): number => [...a].filter((letter, at) => letter !== b[at]).length;

/**
 * The next word of a shortest way: by common words if they make one that is as
 * short, and the commonest of those that will do. null if they are the same.
 */
export function onward(from: string, to: string): string | null {
  if (from === to) return null;
  const net = netOf(from.length);
  const [start, goal] = [net.place.get(from)!, net.place.get(to)!];
  const all = stepsFrom(net, goal);
  const common = stepsFrom(net, goal, (n) => net.level[n]! > 0 || n === start);
  const steps = common[start] === all[start] ? common : all;
  const nearer = net.next[start]!.filter((n) => steps[n] === steps[start]! - 1);
  const rank = (n: number) => net.level[n] || 4;
  return net.words[nearer.reduce((best, n) => (rank(n) < rank(best) ? n : best))]!;
}

/** A whole shortest way, both ends with it. */
export function shortest(from: string, to: string): string[] {
  const way = [from];
  for (let next = onward(from, to); next; next = onward(next, to)) way.push(next);
  return way;
}
