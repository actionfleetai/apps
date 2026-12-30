// Finds every play that a rack has on a board: the way of Appel and Jacobson.
// A play must touch a letter that lies there, so it has a square beside one, an
// anchor. From each anchor the search goes back over free squares and then on,
// letter by letter, only where some word goes on so.
import type { Dictionary, WordNode } from '../../kit/words/index.ts';
import { letterTimes, middleOf, VALUES, WHOLE_RACK, wordTimes, type Bonus, type Laid } from './board.ts';

export interface Position {
  /** A small letter, a capital where a blank stands for it, or ''. */
  cells: readonly string[];
  size: number;
  bonus: readonly Bonus[];
  /** The letters to play, a blank as `?`. */
  letters: string;
  /** How many letters a whole rack has. */
  rack: number;
}
/** A play, as long as `visit` runs. */
export interface Found {
  score: number;
  /** How many of each letter stay on the rack, 0 for a to 25 for z, then the blanks. */
  left: Int8Array;
  /** How many letters stay. */
  stay: number;
  laid(): Laid[];
  /** The word along the letters laid. */
  main(): string;
  /** The words that cross it. */
  across(): string[];
}

const ALL = (1 << 26) - 1;
const A = 97;
const POINTS = Array.from({ length: 26 }, (_, n) => VALUES[String.fromCharCode(A + n)]!);

/**
 * Calls `visit` with each play. `steps` is how many letters it may try in all:
 * with two blanks there is far more to try than a move has time for.
 */
export function findPlays({ cells, size, bonus, letters, rack }: Position, dictionary: Dictionary, steps: number, visit: (found: Found) => void): void {
  const squares = size * size;
  const letterAt = new Int8Array(squares).fill(-1);
  const pointsAt = new Int8Array(squares);
  cells.forEach((cell, at) => {
    if (!cell) return;
    letterAt[at] = cell.toLowerCase().charCodeAt(0) - A;
    pointsAt[at] = VALUES[cell] ?? 0;
  });
  const left = new Int8Array(27);
  for (const one of letters) left[one === '?' ? 26 : one.charCodeAt(0) - A]!++;
  let stay = letters.length;
  const empty = cells.every((cell) => !cell);

  // What is laid now, by its place in the line.
  const put = new Int8Array(size).fill(-1);
  const isBlank = new Uint8Array(size);
  const allowed = new Int32Array(squares);
  /** What a word across a square counts without the new letter, or -1 where there is none. */
  const crossing = new Int16Array(squares);

  for (const step of [1, size]) {
    const over = step === 1 ? size : 1;
    /** The letters that stand next to a square across the line, going one way. */
    const beside = (at: number, way: number): number[] => {
      const some: number[] = [];
      for (let one = at + way; one >= 0 && one < squares && letterAt[one]! >= 0 && (over !== 1 || Math.floor(one / size) === Math.floor(at / size)); one += way) some.push(one);
      return some;
    };
    for (let at = 0; at < squares; at++) {
      allowed[at] = ALL;
      crossing[at] = -1;
      if (letterAt[at]! >= 0) continue;
      const before = beside(at, -over).reverse();
      const behind = beside(at, over);
      if (!before.length && !behind.length) continue;
      crossing[at] = [...before, ...behind].reduce((all, one) => all + pointsAt[one]!, 0);
      let node: WordNode = dictionary.root;
      for (const one of before) node = node && dictionary.next(node, letterAt[one]!);
      let mask = 0;
      const can = node ? dictionary.letters(node) : 0;
      for (let letter = 0; letter < 26; letter++) {
        if (!(can & (1 << letter))) continue;
        let on = dictionary.next(node, letter);
        for (const one of behind) on = on && dictionary.next(on, letterAt[one]!);
        if (on && dictionary.ends(on)) mask |= 1 << letter;
      }
      allowed[at] = mask;
    }

    for (let line = 0; line < size; line++) {
      const start = step === 1 ? line * size : line;
      const square = (place: number) => start + place * step;
      const isAnchor = (place: number) => {
        const at = square(place);
        if (letterAt[at]! >= 0) return false;
        if (empty) return at === middleOf(size);
        return crossing[at]! >= 0 || (place > 0 && letterAt[at - step]! >= 0) || (place < size - 1 && letterAt[at + step]! >= 0);
      };
      const tell = (first: number, end: number) => {
        let score = 0;
        let times = 1;
        let others = 0;
        for (let place = first; place < end; place++) {
          const at = square(place);
          if (put[place]! < 0) {
            score += pointsAt[at]!;
            continue;
          }
          const points = (isBlank[place] ? 0 : POINTS[put[place]!]!) * letterTimes(bonus[at]!);
          score += points;
          times *= wordTimes(bonus[at]!);
          if (crossing[at]! >= 0) others += (crossing[at]! + points) * wordTimes(bonus[at]!);
        }
        const fresh = () => Array.from({ length: end - first }, (_, k) => first + k).filter((place) => put[place]! >= 0);
        const letter = (place: number) => String.fromCharCode(A + (put[place]! >= 0 ? put[place]! : letterAt[square(place)]!));
        visit({
          score: score * times + others + (letters.length - stay === rack ? WHOLE_RACK : 0),
          left,
          stay,
          laid: () => fresh().map((place) => ({ at: square(place), letter: letter(place), ...(isBlank[place] && { blank: true }) })),
          main: () => {
            let text = '';
            for (let place = first; place < end; place++) text += letter(place);
            return text;
          },
          across: () => fresh().filter((place) => crossing[square(place)]! >= 0).map((place) => {
            const text = (way: number) => beside(square(place), way).map((one) => String.fromCharCode(A + letterAt[one]!));
            return text(-over).reverse().join('') + letter(place) + text(over).join('');
          }),
        });
      };
      /** Tries each letter of the rack that may follow, and `then` goes on from it. */
      const each = (node: WordNode, mask: number, place: number, then: (next: WordNode) => void) => {
        const can = dictionary.letters(node) & mask;
        for (let letter = 0; letter < 26; letter++) {
          if (!(can & (1 << letter))) continue;
          const next = dictionary.next(node, letter);
          // A blank only for a letter that is not there: it counts nothing.
          const from = left[letter]! > 0 ? letter : left[26]! > 0 ? 26 : -1;
          if (from < 0) continue;
          if (--steps < 0) return;
          left[from]!--;
          stay--;
          put[place] = letter;
          isBlank[place] = from === 26 ? 1 : 0;
          then(next);
          put[place] = -1;
          left[from]!++;
          stay++;
        }
      };
      /** On from a square, to the right or down. */
      const goOn = (node: WordNode, first: number, place: number, anchor: number) => {
        if (place < size && letterAt[square(place)]! >= 0) {
          const next = dictionary.next(node, letterAt[square(place)]!);
          if (next) goOn(next, first, place + 1, anchor);
          return;
        }
        if (place > anchor && place - first > 1 && dictionary.ends(node)) tell(first, place);
        if (place < size && stay) each(node, allowed[square(place)]!, place, (next) => goOn(next, first, place + 1, anchor));
      };
      let free = 0;
      for (let place = 0; place < size; place++) {
        if (letterAt[square(place)]! >= 0) {
          free = 0;
          continue;
        }
        if (!isAnchor(place)) {
          free++;
          continue;
        }
        if (place > 0 && letterAt[square(place - 1)]! >= 0) {
          let first = place - 1;
          while (first > 0 && letterAt[square(first - 1)]! >= 0) first--;
          let node: WordNode = dictionary.root;
          for (let one = first; one < place; one++) node = node && dictionary.next(node, letterAt[square(one)]!);
          if (node) goOn(node, first, place, place);
        } else {
          // Each way to fill the free squares before the anchor: the letters move back by one as another follows.
          const begin = (node: WordNode, many: number) => {
            goOn(node, place - many, place, place);
            if (many === free || stay < 2) return;
            for (let one = place - many; one < place; one++) {
              put[one - 1] = put[one]!;
              isBlank[one - 1] = isBlank[one]!;
            }
            each(node, ALL, place - 1, (next) => begin(next, many + 1));
            for (let one = place - 1; one >= place - many; one--) {
              put[one] = put[one - 1]!;
              isBlank[one] = isBlank[one - 1]!;
            }
            put[place - many - 1] = -1;
          };
          begin(dictionary.root, 0);
        }
        free = 0;
      }
    }
  }
}
