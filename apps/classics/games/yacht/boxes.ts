// The boxes of the sheet, and what dice are worth in each. The rules of a
// house are a list of boxes; a new way to score is a new list here.
import { alike, counts, groups, hasRun, longestRun, sum } from '../../kit/engines/dice/rules.ts';
import { PARS, type Pars } from './pars.ts';

export interface Box {
  id: string;
  label: string;
  /** What goes in it, in a few words. */
  about: string;
  score(dice: readonly number[]): number;
  /** The face, for the upper half: ones to sixes. */
  face?: number;
  /** Its points when the dice are a joker: a further five of a kind (see `stars`). */
  joker?: number;
  /**
   * What it brings on average, in hundredths of a point: when it alone is
   * played for in one turn, and over a whole game well played. The computer
   * player knows from these what filling a box gives up.
   */
  par: readonly [one: number, all: number];
}
export interface Rules {
  boxes: readonly Box[];
  /** The upper half brings `points` more from `from` on. */
  bonus: { from: number; points: number } | null;
  /** A five of a kind after the first brings this much more, and can be a joker. */
  stars: number;
}

const NAMES = ['', 'Ones', 'Twos', 'Threes', 'Fours', 'Fives', 'Sixes'];
const make = (pars: Pars, boxes: Omit<Box, 'par'>[]): Box[] => boxes.map((box) => ({ ...box, par: pars[box.id] ?? [0, 0] }));

const upper = [1, 2, 3, 4, 5, 6].map((face) => ({ id: NAMES[face]!.toLowerCase(), label: NAMES[face]!, about: `The sum of the ${NAMES[face]!.toLowerCase()}`, face, score: (dice: readonly number[]) => counts(dice)[face]! * face }));
/** `n` of a face, and only those count. */
const same = (id: string, label: string, n: number) => ({ id, label, about: `${n} alike: the sum of those ${n}`, score: (dice: readonly number[]) => alike(dice, n) * n });
/** Groups of different faces, and only those count. */
const set = (id: string, label: string, sizes: readonly number[], about: string) => ({ id, label, about, score: (dice: readonly number[]) => (groups(dice, sizes) ?? []).reduce((all, face, n) => all + face * sizes[n]!, 0) });
const run = (id: string, label: string, low: number, high: number, points: number) => ({ id, label, about: `${Array.from({ length: high - low + 1 }, (_, n) => low + n).join(' ')}: ${points} points`, score: (dice: readonly number[]) => (hasRun(dice, low, high) ? points : 0) });
const chance = (label: string) => ({ id: 'chance', label, about: 'The sum of any dice', score: sum });
const all = (label: string, count: number, points: number) => ({ id: 'all', label, about: `All ${count} alike: ${points} points`, score: (dice: readonly number[]) => (alike(dice, count) ? points : 0) });
const isFull = (dice: readonly number[]) => groups(dice, [3, 2]) !== null;

const yacht: Rules = {
  boxes: make(PARS.yacht, [
    ...upper,
    { id: 'full', label: 'Full house', about: 'Three alike and two alike: the sum', score: (dice) => (isFull(dice) ? sum(dice) : 0) },
    same('four', 'Four of a kind', 4),
    run('low', 'Little straight', 1, 5, 30),
    run('high', 'Big straight', 2, 6, 30),
    chance('Choice'),
    all('Yacht', 5, 50),
  ]),
  bonus: null, stars: 0,
};
const yatzy: Rules = {
  boxes: make(PARS.yatzy, [
    ...upper,
    same('pair', 'One pair', 2),
    set('pairs', 'Two pairs', [2, 2], 'Two pairs: the sum of the four'),
    same('three', 'Three alike', 3),
    same('four', 'Four alike', 4),
    run('low', 'Small straight', 1, 5, 15),
    run('high', 'Large straight', 2, 6, 20),
    set('full', 'Full house', [3, 2], 'Three alike and two alike: the sum'),
    chance('Chance'),
    all('Yatzy', 5, 50),
  ]),
  bonus: { from: 63, points: 50 }, stars: 0,
};
const american: Rules = {
  boxes: make(PARS.american, [
    ...upper,
    { id: 'three', label: 'Three alike', about: 'Three alike: the sum of all five', score: (dice) => (alike(dice, 3) ? sum(dice) : 0) },
    { id: 'four', label: 'Four alike', about: 'Four alike: the sum of all five', score: (dice) => (alike(dice, 4) ? sum(dice) : 0) },
    { id: 'full', label: 'Full house', about: 'Three alike and two alike: 25 points', joker: 25, score: (dice) => (isFull(dice) ? 25 : 0) },
    { id: 'low', label: 'Short straight', about: 'Four in a row: 30 points', joker: 30, score: (dice) => (longestRun(dice) >= 4 ? 30 : 0) },
    { id: 'high', label: 'Long straight', about: 'Five in a row: 40 points', joker: 40, score: (dice) => (longestRun(dice) >= 5 ? 40 : 0) },
    chance('Chance'),
    all('Five alike', 5, 50),
  ]),
  bonus: { from: 63, points: 35 }, stars: 100,
};
/** Six dice, by the Scandinavian rules. */
const six: Rules = {
  boxes: make(PARS.six, [
    ...upper,
    same('pair', 'One pair', 2),
    set('pairs', 'Two pairs', [2, 2], 'Two pairs: the sum of the four'),
    set('trio', 'Three pairs', [2, 2, 2], 'Three pairs: the sum'),
    same('three', 'Three alike', 3),
    same('four', 'Four alike', 4),
    same('five', 'Five alike', 5),
    run('low', 'Small straight', 1, 5, 15),
    run('high', 'Large straight', 2, 6, 20),
    run('whole', 'Full straight', 1, 6, 21),
    set('full', 'Full house', [3, 2], 'Three alike and two alike: the sum of the five'),
    set('villa', 'Villa', [3, 3], 'Three alike, twice: the sum'),
    set('tower', 'Tower', [4, 2], 'Four alike and two alike: the sum'),
    chance('Chance'),
    all('Maxi', 6, 100),
  ]),
  bonus: { from: 84, points: 100 }, stars: 0,
};

const RULES = { yacht, yatzy, american };
const halves = new Map<Rules, Rules>();
/** The boxes a table plays with. */
export function rulesOf(o: { rules: keyof typeof RULES; dice: number; sheet: 'whole' | 'upper' }): Rules {
  const rules = o.dice === 6 ? six : RULES[o.rules];
  if (o.sheet === 'whole') return rules;
  let half = halves.get(rules);
  if (!half) halves.set(rules, (half = { ...rules, boxes: rules.boxes.filter((box) => box.face) }));
  return half;
}
