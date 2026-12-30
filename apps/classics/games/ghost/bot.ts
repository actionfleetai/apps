// The computer player. It knows more or fewer words by its level, looks ahead
// through those it knows, and bluffs when each of them would lose.
import { div, type Rng } from '../../kit/rules/index.ts';
import type { Move, O } from './rules.ts';
import { isIn, LONGEST, wordsWith, type Book } from './words.ts';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';
/** A sure loss, and what the shares of all players add up to. */
const ALL = 1000;

interface Way {
  move: Move;
  letters: string;
  /** The words it knows that these letters lead to. */
  words: string[];
}
/** Where the words lead from these letters, a way for each letter and end. */
function waysOn(letters: string, words: string[], front: boolean): Way[] {
  const ways = new Map<string, Way>();
  const put = (move: Move, word: string): void => {
    const next = move.front ? move.add + letters : letters + move.add;
    const key = move.front ? `${next}.` : next;
    const way = ways.get(key);
    if (!way) ways.set(key, { move, letters: next, words: [word] });
    else if (way.words.at(-1) !== word) way.words.push(word);
  };
  for (const word of words) {
    if (!front) {
      put({ add: word[letters.length]! }, word);
      continue;
    }
    for (let at = word.indexOf(letters); at >= 0; at = word.indexOf(letters, at + 1)) {
      if (at + letters.length < word.length) put({ add: word[at + letters.length]! }, word);
      if (at > 0) put({ add: word[at - 1]!, front: true }, word);
    }
  }
  return [...ways.values()];
}

/** Who will lose, if everyone knows these words, keeps out of trouble, and has no other plan. */
class Ahead {
  private seen = new Map<string, number[]>();
  private left: number;
  private o: O;
  private players: number;

  constructor(o: O, players: number, budget: number) {
    this.o = o;
    this.players = players;
    this.left = budget;
  }

  /** How likely each player is to lose, out of 1000, the one who moved here first. */
  after(way: Way): number[] {
    // Those who know no more than these words see the end of one in them.
    if (way.letters.length >= this.o.shortest && way.words.includes(way.letters)) return [ALL, ...Array(this.players - 1).fill(0)];
    const then = this.shares(way.letters, way.words.filter((word) => word.length > way.letters.length));
    return [then.at(-1)!, ...then.slice(0, -1)];
  }

  /** The same, the one to move first. */
  private shares(letters: string, words: string[]): number[] {
    const { players } = this;
    const known = this.seen.get(letters);
    if (known) return known;
    this.left -= words.length + 4;
    if (this.left < 0) return Array(players).fill(div(ALL, players));
    // The shortest way to an answer is through the fewest words.
    const ways = waysOn(letters, words, this.o.front).sort((a, b) => a.words.length - b.words.length);
    let least = ALL + 1;
    let sum: number[] = [];
    let count = 0;
    for (const way of ways) {
      const shares = this.after(way);
      if (shares[0]! > least) continue;
      if (shares[0]! < least) {
        least = shares[0]!;
        sum = Array(players).fill(0);
        count = 0;
      }
      sum = sum.map((one, n) => one + shares[n]!);
      count++;
      if (players === 2 && least === 0) break;
    }
    const shares = sum.map((one) => div(one, count));
    if (this.left >= 0) this.seen.set(letters, shares);
    return shares;
  }
}

/** A letter that ends no word and sounds as if one could follow: it may pass for a word the others do not know. */
function bluff(o: O, letters: string, rng: Rng): Move {
  const counts: Book = o.words === 'full' ? 4 : 3;
  const able = (letters.length < LONGEST ? [...ALPHABET] : []).flatMap((add): Move[] => (o.front && letters ? [{ add }, { add, front: true }] : [{ add }])).filter((move) => {
    const next = move.front ? move.add + letters : letters + move.add;
    return next.length < o.shortest || !isIn(counts, next);
  });
  const sounds = able.filter((move) => {
    const heard = move.front ? move.add + letters.slice(0, 2) : letters.slice(-2) + move.add;
    return wordsWith(2, heard, true, 0).length > 8;
  });
  return able.length ? rng.pick(sounds.length ? sounds : able) : { challenge: true };
}

export function think(o: O, letters: string, players: number, level: 1 | 2 | 3, rng: Rng): Move {
  if (!letters) {
    // Any letter will do, but a good player knows a few that are better.
    const able = rng.shuffle([...'abcdefghijklmnoprstuvwy']).slice(0, level === 3 && !o.front ? 5 : 1);
    if (able.length === 1) return { add: able[0]! };
    const ahead = new Ahead(o, players, 60_000);
    const book: Book = o.words === 'full' ? 4 : 3;
    const risks = able.map((add) => ({ add, risk: ahead.after({ move: { add }, letters: add, words: wordsWith(book, add, false, o.shortest) })[0]! }));
    return { add: risks.reduce((best, one) => (one.risk < best.risk ? one : best)).add };
  }
  let book: Book = level === 3 && o.words === 'full' ? 4 : level;
  let words = wordsWith(book, letters, o.front, o.shortest);
  if (!words.length) {
    const any = level === 1 ? [] : wordsWith(4, letters, o.front, o.shortest);
    const doubts = letters.length > 1 && (level === 3 ? !any.length : level === 2 ? rng.chance(any.length ? 1 : 4, any.length ? 3 : 5) : rng.chance(3, 5));
    if (doubts || letters.length >= LONGEST) return { challenge: true };
    // It feels there is a word, and goes along with it.
    if (!any.length) return bluff(o, letters, rng);
    book = 4;
    words = any;
  }
  const ways = waysOn(letters, words, o.front);
  // A beginner sees no further than the letter they add, and not always that.
  if (level === 1) {
    const safe = ways.filter((way) => way.letters.length < o.shortest || !way.words.includes(way.letters));
    return rng.chance(1, 8) || !safe.length ? (rng.chance(1, 2) ? rng.pick(ways).move : bluff(o, letters, rng)) : rng.pick(safe).move;
  }
  const ahead = new Ahead(o, players, level === 3 ? 90_000 : 6_000);
  const counts: Book = o.words === 'full' ? 4 : 3;
  const rated = ways.sort((a, b) => a.words.length - b.words.length).map((way) => {
    // It may know too few words to see that this is one.
    const ends = way.letters.length >= o.shortest && isIn(counts, way.letters) && (level === 3 || way.words.includes(way.letters) || rng.chance(3, 5));
    const risk = ends ? ALL + 1 : ahead.after(way)[0]!;
    return { way, risk: level === 2 && !ends ? Math.max(0, risk - rng.below(ALL)) : risk };
  });
  const least = Math.min(...rated.map((one) => one.risk));
  if (least > ALL) return bluff(o, letters, rng);
  const best = rated.filter((one) => one.risk === least).map((one) => one.way);
  // As good as lost: the way with the most words leaves the others the most to get wrong.
  if (least === ALL) return best.reduce((most, way) => (way.words.length > most.words.length ? way : most)).move;
  // Of moves as good as each other, one towards words that people know.
  const known = best.filter((way) => wordsWith(2, way.letters, o.front, o.shortest).length > 0);
  return rng.pick(known.length ? known : best).move;
}
