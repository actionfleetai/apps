// A set of letters, one of them in the middle: make words that use the middle
// letter. Everyone has the same set. In a race each finds words alone; together
// all find them for one list.
import { choice, defineGame, div, flag, refuse, type Result, type Rng } from '../../kit/rules/index.ts';
import { commonWords, dictionary } from '../../kit/words/index.ts';

const options = {
  letters: choice('Letters', [[7, 'Seven'], [6, 'Six']], 7, 'One is in the middle, the others lie round it.'),
  shortest: choice('Shortest word', [[3, '3 letters'], [4, '4 letters']], 4),
  time: choice('Time', [[0, 'No limit'], [3, '3 min'], [5, '5 min'], [10, '10 min']], 0),
  goal: choice('Goal', [[20, 'Leaf'], [35, 'Bud'], [50, 'Bloom'], [70, 'Garden']], 50, 'The rank it takes to win: a fifth, a third, half or most of the points.'),
  words: choice('Words to find', [['everyday', 'Everyday'], ['common', 'Common']], 'common', 'How well known they are.'),
  size: choice('Set', [['usual', 'Usual'], ['large', 'Large']], 'usual', 'How many words there are to find: about 20 to 60, or 45 to 110.'),
  rare: flag('Rarer words', true, 'Any other word in the dictionary counts too, for one point.'),
  way: choice('Play', [['race', 'Race'], ['together', 'Together']], 'race', 'With others: each for themselves, or all on one list.'),
};
/** Fewest and most words of a set. */
const SIZES = { everyday: [15, 60], common: [20, 60], large: [45, 110] } as const;
/** Ranks by share of all points, in hundredths. */
const RANKS = [[0, 'Seed'], [10, 'Sprout'], [20, 'Leaf'], [35, 'Bud'], [50, 'Bloom'], [70, 'Garden']] as const;
/** For a word with every letter of the set. */
const PRIZE = 5;

export interface Found {
  word: string;
  points: number;
  /** It uses every letter. */
  all: boolean;
  /** It is not one of the words to find. */
  rare: boolean;
  seat: number;
}
export type Move = { word: string } | { finish: true };
interface State {
  middle: string;
  /** The other letters. */
  ring: string;
  shortest: number;
  /** The words to find are everyday ones only. */
  everyday: boolean;
  goal: number;
  rare: boolean;
  timed: boolean;
  /** The words to find, the shortest first. */
  words: string[];
  shared: boolean;
  seats: number;
  /** The words found, the first first: a list for each seat, or one for all. */
  lists: Found[][];
  /** Seats that have finished. */
  done: number[];
  /** Time is up. */
  late: boolean;
}
export interface Rank {
  name: string;
  /** From this many points. */
  at: number;
  /** It takes this one to win. */
  goal: boolean;
}
export interface View {
  middle: string;
  ring: string;
  shortest: number;
  everyday: boolean;
  /** How many words there are to find, and their points. */
  count: number;
  total: number;
  ranks: Rank[];
  timed: boolean;
  shared: boolean;
  /** Your list; for whoever watches a race, an empty one until it is over. */
  found: Found[];
  points: number;
  /** For each seat: its points and how many words it found. In a race each has its own; together it is what they gave. */
  each: { points: number; words: number }[];
  done: number[];
  /** Once it is over: every word there was, and the rarer ones found, with the seats that found them. */
  words: { word: string; all: boolean; rare: boolean; by: number[] }[] | null;
}

// ---------- the letters ----------

const maskOf = (word: string): number => {
  let mask = 0;
  for (let n = 0; n < word.length; n++) mask |= 1 << (word.charCodeAt(n) - 97);
  return mask;
};
const size = (mask: number): number => {
  let n = 0;
  for (; mask; mask &= mask - 1) n++;
  return n;
};
const lettersOf = (mask: number): string[] => [...'abcdefghijklmnopqrstuvwxyz'].filter((_, n) => mask & (1 << n));

type Word = readonly [word: string, mask: number];
const known: Word[][] = [];
/** Words up to a level of commonness that fit some set, the shortest first. */
function wordsUpTo(level: 1 | 2): Word[] {
  return (known[level] ??= [3, 4, 5, 6, 7, 8, 9, 10].flatMap((length) => commonWords(length, level)).map((word) => [word, maskOf(word)] as const).filter(([, mask]) => size(mask) <= 7));
}
const fitting = (list: Word[], middle: string, ring: string, shortest: number): string[] => {
  const set = maskOf(middle + ring);
  const must = maskOf(middle);
  return list.filter(([word, mask]) => word.length >= shortest && (mask & ~set) === 0 && (mask & must) !== 0).map(([word]) => word);
};

/** Letters with at least one word that uses them all, and as many words as the set should have. */
function deal(o: { letters: number; shortest: number; words: string; size: string }, rng: Rng): Pick<State, 'middle' | 'ring' | 'words'> {
  const list = wordsUpTo(o.words === 'everyday' ? 1 : 2);
  const [fewest, most] = o.size === 'large' ? SIZES.large : SIZES[o.words as 'everyday' | 'common'];
  // With an S most words would come twice, one and many.
  const s = maskOf('s');
  const sets = [...new Set(list.map(([, mask]) => mask).filter((mask) => size(mask) === o.letters && !(mask & s)))];
  for (;;) {
    const [middle, ...ring] = rng.shuffle(lettersOf(rng.pick(sets)));
    const words = fitting(list, middle!, ring.join(''), o.shortest);
    if (words.length >= fewest && words.length <= most) return { middle: middle!, ring: ring.join(''), words };
  }
}

// ---------- points ----------

type Set = Pick<State, 'middle' | 'ring' | 'shortest'>;
const usesAll = ({ middle, ring }: Set, word: string): boolean => maskOf(word) === maskOf(middle + ring);
const pointsOf = (set: Set, word: string, rare: boolean): number => (rare ? 1 : word.length - set.shortest + 1) + (usesAll(set, word) ? PRIZE : 0);
const sum = (list: { points: number }[]): number => list.reduce((all, { points }) => all + points, 0);
const totalOf = (state: State): number => state.words.reduce((all, word) => all + pointsOf(state, word, false), 0);
const ranksOf = (state: State): Rank[] => {
  const total = totalOf(state);
  return RANKS.map(([share, name]) => ({ name, at: div(total * share + 99, 100), goal: share === state.goal }));
};
const rankAt = (ranks: Rank[], points: number): Rank => ranks.filter((rank) => rank.at <= points).at(-1)!;

const listOf = (state: State, seat: number): Found[] => state.lists[state.shared ? 0 : seat]!;
const foundAll = (state: State, list: Found[]): boolean => list.filter((one) => !one.rare).length === state.words.length;

function over(state: State): Result | null {
  const ranks = ranksOf(state);
  const goal = ranks.find((rank) => rank.goal)!;
  const { seats, late } = state;
  const everyone = Array.from({ length: seats }, (_, n) => n);
  const all = state.done.length === seats;
  if (state.shared) {
    const list = state.lists[0]!;
    const points = sum(list);
    const every = foundAll(state, list);
    if (!every && !late && !all) return null;
    const won = points >= goal.at;
    const at = rankAt(ranks, points).name;
    const reason = every ? 'Every word found' : `${late ? 'Time is up, at' : 'Finished at'} ${at}${won ? '' : `, short of ${goal.name}`}`;
    return { winners: won ? everyone : [], reason, scores: everyone.map(() => points) };
  }
  const scores = state.lists.map(sum);
  const best = Math.max(...scores);
  const winners = best ? everyone.filter((seat) => scores[seat] === best) : [];
  if (!state.timed && best >= goal.at) return { winners, reason: `First to ${goal.name}`, scores };
  if (!late && !all) return null;
  return { winners, reason: best ? `${late ? 'Time is up' : 'Everyone has finished'}: ${winners.length > 1 ? 'as many points' : 'the most points'}` : 'Nobody found a word', scores };
}

// ---------- the computer player ----------

function bot(view: View, { seat, level, rng }: { seat: number; level: 1 | 2 | 3; rng: Rng }): Move {
  const others = view.each.map((_, n) => n).filter((n) => n !== seat);
  const waited = others.length > 0 && others.every((n) => view.done.includes(n));
  // Once the others only wait, it goes on no longer than it needs to.
  if (waited && (view.shared || others.every((n) => view.each[n]!.points < view.each[seat]!.points))) return { finish: true };
  const have = new Set(view.found.map(({ word }) => word));
  const longest = [6, 7, 10][level - 1]!;
  const left = fitting(wordsUpTo(level === 1 || view.everyday ? 1 : 2), view.middle, view.ring, view.shortest).filter((word) => word.length <= longest && !have.has(word));
  if (!left.length) return { finish: true };
  // Short words come to mind first, and now and then a long one.
  return { word: rng.pick(rng.chance(1, 4) ? left : left.slice(0, 6)) };
}

// ---------- the game ----------

export const game = defineGame<typeof options, State, Move, View>({
  options,
  check: (o) => (o.words === 'everyday' && o.size === 'large' ? 'Everyday words are too few for a large set.' : null),
  seats: [1, 4],
  setup(o, seats, ctx) {
    const shared = seats === 1 || o.way === 'together';
    if (o.time) ctx.wake(o.time * 60_000);
    return {
      ...deal(o, ctx.rng), shortest: o.shortest, everyday: o.words === 'everyday', goal: o.goal, rare: o.rare, timed: o.time > 0,
      shared, seats, lists: Array.from({ length: shared ? 1 : seats }, () => []), done: [], late: false,
    };
  },
  turn: (state) => (over(state) ? [] : Array.from({ length: state.seats }, (_, n) => n).filter((n) => !state.done.includes(n))),
  moves: () => null,
  play(state, seat, move, ctx) {
    if ('finish' in move && move.finish === true) {
      state.done.push(seat);
      return;
    }
    if (!('word' in move) || typeof move.word !== 'string') return refuse('word', 'Send a word.');
    const word = move.word.toLowerCase();
    if (!/^[a-z]{1,20}$/.test(word)) return refuse('word', 'A word has only letters.');
    const { middle, ring, shortest } = state;
    const strange = [...word].find((letter) => letter !== middle && !ring.includes(letter));
    if (strange) return refuse('letter', `${strange.toUpperCase()} is not one of the letters.`);
    if (word.length < shortest) return refuse('short', `A word has at least ${shortest} letters.`);
    if (!word.includes(middle)) return refuse('middle', `Use the middle letter, ${middle.toUpperCase()}.`);
    const list = listOf(state, seat);
    if (list.some((one) => one.word === word)) return refuse('again', `“${word}” is found already.`);
    const rare = !state.words.includes(word);
    if (rare && !dictionary().isWord(word)) return refuse('list', `“${word}” is not in the word list.`);
    if (rare && !state.rare) return refuse('rare', `“${word}” is a word, but not one of those to find.`);
    const all = usesAll(state, word);
    list.push({ word, points: pointsOf(state, word, rare), all, rare, seat });
    // In a race nobody hears what another does.
    ctx.note(all ? 'chime' : 'score', { word }, state.shared ? undefined : [seat]);
  },
  over,
  wake(state) {
    state.late = true;
  },
  view(state, seat, stopped = false) {
    // Someone may have given up, which the rules do not hear of.
    const ended = stopped || over(state) !== null;
    const { middle, ring, shortest, everyday, timed, shared, lists, done, words } = state;
    const found = seat === null && !shared && !ended ? [] : listOf(state, seat ?? 0);
    const given = lists.flat();
    const by = (word: string) => given.filter((one) => one.word === word).map((one) => one.seat);
    const rarer = [...new Set(given.filter((one) => one.rare).map(({ word }) => word))];
    return {
      middle, ring, shortest, everyday, timed, shared, done, found,
      count: words.length,
      total: totalOf(state),
      ranks: ranksOf(state),
      points: sum(found),
      each: Array.from({ length: state.seats }, (_, n) => {
        const own = given.filter((one) => one.seat === n);
        return { points: sum(own), words: own.length };
      }),
      words: ended ? [...words.map((word) => ({ word, rare: false })), ...rarer.map((word) => ({ word, rare: true }))].map((one) => ({ ...one, all: usesAll(state, one.word), by: by(one.word) })) : null,
    };
  },
  // In a race only the points of the others are told: other words may have brought them.
  redeal(state, seat, rng) {
    if (state.shared) return state;
    for (const [n, list] of state.lists.entries()) {
      if (n === seat) continue;
      for (const one of list) {
        const like = state.words.filter((word) => !list.some((other) => other.word === word) && pointsOf(state, word, false) === one.points);
        if (!one.rare && like.length) Object.assign(one, { word: rng.pick(like) });
      }
      for (const one of list) one.all = usesAll(state, one.word);
    }
    return state;
  },
  bot,
  // It thinks longer the more is found, and leaves people the time to find words too.
  pace(state, seat, level) {
    const n = listOf(state, seat).length;
    const wait = [20_000, 13_000, 8_000][level - 1]! + n * [900, 600, 400][level - 1]! + ((n * 7) % 5) * 700;
    return state.done.length === state.seats - 1 ? (state.shared ? 1500 : div(wait, 2)) : state.shared ? wait * 2 : wait;
  },
  say(before, _, move) {
    if (before.seats === 1) return '';
    if ('finish' in move) return 'finished';
    return before.shared ? move.word.toLowerCase() : '';
  },
  // A word that was found stays known.
  undo: 'never',
  apart: (state) => !state.shared,
  // The last word to find ends it, so with rarer words the points would hang on the order.
  // Only who reaches the goal is put on the day's board: a low one, so that most are.
  daily: { options: { rare: false, goal: 20 }, best: 'highest' },
});
