// The computer player. It finds every play there is and takes one that suits
// its level: an easy one says short words that everyone knows, a hard one
// minds the letters it keeps as well.
import type { BotAsk } from '../../kit/rules/index.ts';
import { commonness, dictionary } from '../../kit/words/index.ts';
import { bagOf, bonuses, sum, type Laid, type Layout } from './board.ts';
import { findPlays } from './finder.ts';
import type { Move, View } from './rules.ts';

/** Letters it may try in one search. Two blanks on a full rack take the most, about half of this. */
const STEPS = 1_500_000;

/** What a letter kept on the rack is worth later, in tenths of a point, from a to z and then a blank. */
const KEEP = [5, -20, 5, 3, 15, -20, -20, 5, -5, -15, -20, -2, 2, 5, -15, 0, -70, 10, 70, 5, -30, -50, -35, 30, 0, 25, 240];
const VOWELS = [0, 4, 8, 14, 20];

/** The same for all that is kept: letters twice are worth less, and so is a rack of only vowels or only the others. */
function keep(left: ArrayLike<number>): number {
  let worth = 0;
  let all = 0;
  for (let n = 0; n < 27; n++) {
    const many = left[n]!;
    if (!many) continue;
    worth += KEEP[n]! * many;
    if (n < 26) {
      worth -= 25 * (many - 1);
      all += many;
    }
  }
  if (left[16] && left[20]) worth += 60;
  const vowels = VOWELS.reduce((some, n) => some + left[n]!, 0);
  return worth - 15 * Math.max(0, Math.abs(2 * vowels - all) - 1);
}

/** The letters that this seat cannot see: in the bag and on the other racks. */
function unseen(view: View): string {
  let bag = bagOf(view.o.size, view.o.blanks);
  for (const one of [...view.cells, ...view.rack]) if (one) bag = bag.replace(/[A-Z]/.test(one) ? '?' : one, '');
  return bag;
}

/** The part of the rack best put back, and what the rest is worth. */
function bestSwap(rack: string): { letters: string; worth: number } {
  let best = { letters: rack, worth: 0 };
  for (let set = 0; set < (1 << rack.length) - 1; set++) {
    const left = new Int8Array(27);
    let letters = '';
    for (let n = 0; n < rack.length; n++) {
      if (set & (1 << n)) letters += rack[n];
      else left[rack[n] === '?' ? 26 : rack.charCodeAt(n) - 97]!++;
    }
    const worth = keep(left);
    if (letters && worth > best.worth) best = { letters, worth };
  }
  return best;
}

export function choose(view: View, { level, rng }: BotAsk<any, Move>): Move {
  const { o, cells, rack, last } = view;
  const words = dictionary();
  if (view.open && last?.did === 'play') {
    const wrong = last.words.some(({ word }) => !words.isWord(word));
    // A hard player knows the list. The others let some words pass.
    if (wrong && rng.chance([4, 7, 10][level - 1]!, 10)) return { do: 'challenge' };
    if (view.final) return { do: 'accept' };
  }
  const position = { cells, size: o.size, bonus: bonuses(o.size, o.layout as Layout), letters: rack, rack: o.rack };
  const others = unseen(view);

  if (level === 3) {
    let best: Laid[] | null = null;
    let most = -Infinity;
    const lastLetters = sum(rack);
    const theirs = sum(others);
    findPlays(position, words, STEPS, (found) => {
      // Once the bag is empty, letters kept count against it, and going out ends the game.
      const later = view.bag > 0 ? keep(found.left) : found.stay ? -10 * found.left.reduce((all, many, n) => all + many * (n === 26 ? 0 : sum(String.fromCharCode(97 + n))), 0) : 10 * (theirs + lastLetters);
      const worth = 10 * found.score + later;
      if (worth > most) [best, most] = [found.laid(), worth];
    });
    const swap = view.maySwap ? bestSwap(rack) : null;
    if (swap && swap.worth > most + 20) return { do: 'swap', letters: swap.letters };
    return best ? { do: 'play', laid: best } : { do: 'pass' };
  }

  // Of the words it knows only some come to mind.
  const [longest, rarest, luck] = level === 1 ? [5, 1, 4] : [8, 3, 6];
  const minds = new Map<string, boolean>();
  const knows = (word: string): boolean => {
    let known = minds.get(word);
    if (known === undefined) {
      const common = commonness(word);
      known = word.length <= longest && common > 0 && common <= rarest && rng.chance(luck, 10);
      minds.set(word, known);
    }
    return known;
  };
  const known: { laid: Laid[]; score: number }[] = [];
  findPlays(position, words, STEPS, (found) => {
    // Medium takes the best, so only a better one is worth a look: with two blanks there are thousands.
    if (rack.length - found.stay > longest || (level === 2 && known.length && found.score <= known.at(-1)!.score)) return;
    if (knows(found.main()) && found.across().every((word) => commonness(word) > 0)) known.push({ laid: found.laid(), score: found.score });
  });
  if (known.length) {
    const some = level === 1 ? Array.from({ length: 3 }, () => rng.pick(known)) : known.slice(-1);
    return { do: 'play', laid: some.reduce((best, one) => (one.score > best.score ? one : best)).laid };
  }
  // It swaps what is hard to use, but not turn after turn: any word is better than that.
  if (view.maySwap && !view.dry) return { do: 'swap', letters: bestSwap(rack).letters };
  let any: Laid[] | null = null;
  findPlays(position, words, STEPS, (found) => {
    if (!any || rack.length - found.stay < any.length) any = found.laid();
  });
  return any ? { do: 'play', laid: any } : view.maySwap ? { do: 'swap', letters: rack } : { do: 'pass' };
}
