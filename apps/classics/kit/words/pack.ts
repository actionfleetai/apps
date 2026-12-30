// How the files in data/ are written. make.mjs packs with this, and a game
// unpacks what it asks for, once, when it first asks.

/** Every printable character that needs no escape in "…", nor in a page. */
export const DIGITS = '!#$%&\'()*+,-./0123456789:;=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_`abcdefghijklmnopqrstuvwxyz{|}~';
/** The same without the small letters. In a list, one stands before each word. */
export const MARKS = '!#$%&\'()*+,-./0123456789:;=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_`{|}~';

// A step in a graph says how far back the next node is. One digit does for 0 to
// 19, two for up to 1657, three for the rest.
export const NEAR = 20;
export const MIDDLE = 18;

/** The place in `of` of each character. */
function places(of: string): Uint8Array {
  const at = new Uint8Array(128);
  for (let n = 0; n < of.length; n++) at[of.charCodeAt(n)] = n;
  return at;
}

/**
 * A graph as numbers. A node is a set of letters, a bit for each, and then one
 * number for each letter: twice the place of the next node, plus 1 if a word
 * ends there. Place 0 is the node that leads nowhere. The root is the last node.
 */
export function unpackGraph(data: { nodes: number; steps: number; text: string }): { graph: Int32Array; root: number } {
  const { nodes, steps, text } = data;
  const digit = places(DIGITS);
  const graph = new Int32Array(nodes + steps);
  const placeOf = new Int32Array(nodes);
  let at = 0;
  for (let node = 1, place = 1; node < nodes; node++) {
    placeOf[node] = place;
    let letters = 0;
    let to = place + 1;
    for (let last = 0; !last; ) {
      const letter = digit[text.charCodeAt(at++)];
      const first = digit[text.charCodeAt(at++)];
      last = first & 1;
      let back = first >> 1;
      if (back >= NEAR + MIDDLE) {
        back = (back - NEAR - MIDDLE) * 8281 + digit[text.charCodeAt(at)] * 91 + digit[text.charCodeAt(at + 1)];
        at += 2;
      } else if (back >= NEAR) back = NEAR + (back - NEAR) * 91 + digit[text.charCodeAt(at++)];
      const ends = letter >= 26 ? 1 : 0;
      letters |= 1 << (letter - 26 * ends);
      graph[to++] = (back === 0 ? 0 : 2 * placeOf[node - back]) + ends;
    }
    graph[place] = letters;
    place = to;
  }
  return { graph, root: 2 * placeOf[nodes - 1] };
}

/**
 * Words of one length, in the order of the alphabet, by kind. A mark is ten
 * times the word's kind, plus how many letters are as in the word before; the
 * other letters follow it.
 */
export function unpackList(text: string, length: number, kinds: number): string[][] {
  const mark = places(MARKS);
  const lists: string[][] = Array.from({ length: kinds }, () => []);
  let word = '';
  for (let at = 0; at < text.length; ) {
    const n = mark[text.charCodeAt(at++)];
    const same = n % 10;
    word = word.slice(0, same) + text.slice(at, at + length - same);
    at += length - same;
    lists[(n - same) / 10].push(word);
  }
  return lists;
}
