// Words in a grid of letters: join neighbours, each cell once in a word.
// Everyone has the same grid and the same time, and time runs for each from
// when they press Start. So nobody has to be there at the same moment, and one
// phone can go round the table.
import { choice, defineGame, div, flag, refuse, type PlayCtx, type Refusal, type Rng, type Values } from '../../kit/rules/index.ts';
import { commonness, dictionary, type WordNode } from '../../kit/words/index.ts';
import { neighbours, trace } from './path.ts';

const options = {
  size: choice('Grid', [[4, '4 × 4'], [5, '5 × 5'], [6, '6 × 6']], 4),
  time: choice('Time', [[60, '1 min'], [120, '2 min'], [180, '3 min'], [0, 'None']], 180, 'For each player, from when they press Start.'),
  shortest: choice('Shortest word', [[3, '3 letters'], [4, '4 letters']], 3),
  shared: flag('Shared words count', false, 'Off: a word that two or more players found counts for nobody.'),
  gold: flag('Gold letters', false, 'A word through a gold letter counts double, through two three times, and so on.'),
};
type O = Values<typeof options>;

export type Move = { word: string } | { start: true } | { done: true };
export interface Found {
  word: string;
  points: number;
}
export interface State {
  o: O;
  /** Small letters, row by row. One cell may hold "qu". */
  grid: string[];
  gold: number[];
  begun: boolean[];
  done: boolean[];
  /** When each seat's time is up, by the clock as it was at `due`: a pause moves them all. 0 without a time. */
  ends: number[];
  /** What the game's timer is set for. 0 when it is not. */
  due: number;
  /** By seat, the first found first. */
  words: Found[][];
  /** Alone: the points to reach. */
  goal: number | null;
}

/** A word on the grid, once all is shown. */
export interface Shown extends Found {
  path: number[];
}
export interface View {
  size: number;
  /** null until you have started, or, watching, until everyone has. */
  grid: string[] | null;
  gold: number[];
  /** Your words; null when watching. */
  words: Found[] | null;
  /** How many words each seat has. */
  counts: number[];
  begun: boolean[];
  done: boolean[];
  /** How long after the table's timer your time is up, in ms. */
  after: number;
  goal: number | null;
  end: null | {
    /** By seat. `also` are the others who found it; `struck`: it counts for nobody. */
    lists: (Shown & { also: number[]; struck: boolean })[][];
    /** The best common words that nobody found. */
    missed: Shown[];
    /** How many words the grid has. */
    all: number;
  };
}

// ---------- words in a grid ----------

const POINTS = [0, 0, 0, 1, 1, 2, 3, 5, 11];
const letters = (text: string) => [...text].map((one) => one.charCodeAt(0) - 97);

/** Every word of a grid, with the most gold letters a way to spell it goes through. */
function search(grid: readonly string[], gold: readonly number[], shortest: number): Map<string, number> {
  const words = dictionary();
  const near = neighbours(Math.sqrt(grid.length));
  const cells = grid.map(letters);
  const used = grid.map(() => false);
  const found = new Map<string, number>();
  const walk = (at: number, from: WordNode, before: string, worth: number): void => {
    let node = from;
    for (const letter of cells[at]!) if (!(node = words.next(node, letter))) return;
    const word = before + grid[at]!;
    const now = worth + (gold.includes(at) ? 1 : 0);
    if (word.length >= shortest && words.ends(node) && (found.get(word) ?? -1) < now) found.set(word, now);
    used[at] = true;
    for (const to of near[at]!) if (!used[to]) walk(to, node, word, now);
    used[at] = false;
  };
  for (let at = 0; at < grid.length; at++) walk(at, words.root, '', 0);
  return found;
}

/** The words of the last grid asked about, with their points: it is asked again and again. */
let last: { key: string; words: Map<string, number> } | null = null;
export function wordsOf(grid: readonly string[], gold: readonly number[], shortest: number): Map<string, number> {
  const key = `${grid} ${gold} ${shortest}`;
  if (last?.key !== key) {
    const words = search(grid, gold, shortest);
    for (const [word, worth] of words) words.set(word, POINTS[Math.min(8, word.length)]! * (1 + worth));
    last = { key, words };
  }
  return last.words;
}

// ---------- a grid ----------

const BAG = 'eeeeeeeeeeeeaaaaaaaaaiiiiiiiioooooooouuuurrrrrrrtttttttnnnnnnnlllllsssssddddggghhhmmmpppcccbbyyffwwkkvxzjq';
/** How many words that everyone knows a grid must have: by its size, for words of 3 letters and of 4. */
const ENOUGH: Record<number, [number, number]> = { 4: [60, 30], 5: [120, 70], 6: [190, 120] };

/** Letters as a language has them. A grid with too few common words, or no long one, is drawn again. */
function draw({ size, shortest }: O, rng: Rng): string[] {
  let best: string[] = [];
  let most = -1;
  for (let k = 0; k < 40; k++) {
    const grid = rng.shuffle([...BAG]).slice(0, size * size).map((one) => (one === 'q' ? 'qu' : one));
    const known = [...search(grid, [], shortest).keys()].filter((word) => [1, 2].includes(commonness(word)));
    const enough = ENOUGH[size]![shortest - 3]!;
    // A long word is worth looking for.
    const worth = Math.min(known.length, enough) + (known.some((word) => word.length >= size + 2) ? 1 : 0);
    if (worth > most) [best, most] = [grid, worth];
    if (most > enough) break;
  }
  return best;
}

/** Cells that some common words go through, so that gold is of use. */
function gild(grid: string[], { size, shortest }: O, rng: Rng): number[] {
  const uses = grid.map(() => 0);
  for (const word of wordsOf(grid, [], shortest).keys()) if (commonness(word)) for (const at of trace(grid, size, word)!) uses[at]!++;
  return rng.shuffle(uses.flatMap((n, at) => (n >= 6 ? [at] : []))).slice(0, size - 2).sort((a, b) => a - b);
}

/** Of a hundred points in words of every day, how many are the goal; and the most it is: more grid does not make a player faster. */
const GOALS: Record<number, [number, number]> = { 60: [11, 7], 120: [19, 14], 180: [26, 20], 0: [50, 60] };

/** Alone you play for a goal. */
function goalOf(grid: string[], gold: number[], o: O): number {
  let all = 0;
  for (const [word, points] of wordsOf(grid, gold, o.shortest)) if (commonness(word) === 1) all += points;
  const [part, most] = GOALS[o.time]!;
  return Math.max(3, Math.min(most, div(all * part, 100)));
}

// ---------- the course of a game ----------

const running = (state: State, seat: number) => state.begun[seat]! && !state.done[seat]!;

/** Found by someone else too. */
const alsoFound = (state: State, seat: number, word: string): number[] => state.words.flatMap((list, n) => (n !== seat && list.some((one) => one.word === word) ? [n] : []));
const scoreOf = (state: State, seat: number): number =>
  state.words[seat]!.reduce((sum, { word, points }) => sum + (state.o.shared || !alsoFound(state, seat, word).length ? points : 0), 0);

/** How often the clock is looked at while someone has yet to start. */
const BEAT = 5000;

/** Sets the timer for the first whose time is up. */
function plan(state: State, ctx: PlayCtx): void {
  const next = state.ends.filter((_, seat) => running(state, seat));
  // Rules are not told of a pause: only a timer that goes off late shows it. Whoever
  // starts after one must not get it as time to play, so until all have started it goes off often.
  if (next.length && !state.begun.every(Boolean)) next.push(ctx.now + BEAT);
  state.due = next.length ? Math.min(...next) : 0;
  ctx.wake(state.due && Math.max(1, state.due - ctx.now));
}

/** Gives back to those under way what a pause took. */
function giveBack(state: State, ctx: PlayCtx): void {
  const late = Math.max(0, ctx.now - state.due);
  state.ends.forEach((_, seat) => running(state, seat) && (state.ends[seat]! += late));
}

function begin(state: State, seat: number, ctx: PlayCtx): void {
  if (state.due) giveBack(state, ctx);
  state.begun[seat] = true;
  state.ends[seat] = ctx.now + state.o.time * 1000;
  plan(state, ctx);
}

function findWord(state: State, seat: number, sent: unknown, ctx: PlayCtx): void | Refusal {
  if (typeof sent !== 'string' || !/^[a-z]{1,72}$/i.test(sent)) return refuse('word', 'Send a word.');
  const word = sent.toLowerCase();
  const { o, grid, gold } = state;
  if (word.length < o.shortest) return refuse('short', `Words have ${o.shortest} letters or more.`);
  const points = wordsOf(grid, gold, o.shortest).get(word);
  if (!points) return trace(grid, o.size, word) ? refuse('list', `“${word}” is not in the word list.`) : refuse('grid', `“${word}” cannot be joined in this grid.`);
  const mine = state.words[seat]!;
  if (mine.some((one) => one.word === word)) return refuse('again', `You have “${word}” already.`);
  mine.push({ word, points });
  ctx.note(points >= 5 ? 'chime' : 'score', { word, points }, [seat]);
  if (mine.length === wordsOf(grid, gold, o.shortest).size) state.done[seat] = true;
}

function shown(state: State): NonNullable<View['end']> {
  const { o, grid, gold } = state;
  const all = wordsOf(grid, gold, o.shortest);
  const lay = (one: Found): Shown => ({ ...one, path: trace(grid, o.size, one.word, { gold })! });
  const taken = new Set(state.words.flat().map((one) => one.word));
  const byWorth = (a: Found, b: Found) => b.points - a.points || b.word.length - a.word.length || (a.word < b.word ? -1 : 1);
  // Only common words: they are all fit for children, and a rare one is nothing to have missed.
  const missed = [...all].flatMap(([word, points]) => (taken.has(word) || !commonness(word) ? [] : [{ word, points }]));
  return {
    lists: state.words.map((list, seat) =>
      list.map((one) => {
        const also = alsoFound(state, seat, one.word);
        return { ...lay(one), also, struck: !o.shared && also.length > 0 };
      }).sort((a, b) => Number(a.struck) - Number(b.struck) || byWorth(a, b))),
    missed: missed.sort(byWorth).slice(0, 20).map(lay),
    all: all.size,
  };
}

// ---------- the computer player ----------

/** How many words it finds in all, by level: in 1, 2 and 3 minutes, and without a time. */
const FINDS: Record<number, [number, number, number]> = { 60: [4, 7, 12], 120: [6, 11, 20], 180: [8, 15, 28], 0: [10, 20, 40] };

/** The commonest words, and of those short ones first: longer ones are harder to see. */
function look(view: View, { shortest }: O, level: 1 | 2 | 3, rng: Rng): string | null {
  const mine = new Set(view.words!.map((one) => one.word));
  const longest = [4, 6, 12][level - 1]!;
  const known = [...wordsOf(view.grid!, view.gold, shortest).keys()].filter((word) => {
    const common = commonness(word);
    return common > 0 && common <= level && word.length <= longest && !mine.has(word);
  });
  if (!known.length) return null;
  // Of a few that come to mind it takes the longest, a good player from more of them.
  const some = Array.from({ length: level }, () => rng.pick(known));
  return some.reduce((best, word) => (word.length > best.length ? word : best));
}

export const game = defineGame<typeof options, State, Move, View>({
  options,
  seats: [1, 6],
  hidden: true,
  setup(o, seats, ctx) {
    const grid = draw(o, ctx.rng);
    const gold = o.gold ? gild(grid, o, ctx.rng) : [];
    const each = <T>(value: () => T): T[] => Array.from({ length: seats }, value);
    // Without a time there is nothing to press Start for.
    return { o, grid, gold, begun: each(() => !o.time), done: each(() => false), ends: each(() => 0), due: 0, words: each(() => []), goal: seats === 1 ? goalOf(grid, gold, o) : null };
  },
  turn: (state) => state.done.flatMap((done, seat) => (done ? [] : [seat])),
  // Listing the words would tell them.
  moves: () => null,
  play(state, seat, move, ctx) {
    if ('start' in move && move.start === true) {
      if (state.begun[seat]) return refuse('start', 'You have started.');
      begin(state, seat, ctx);
      return ctx.note('turn', { start: true }, [seat]);
    }
    if (!state.begun[seat]) return refuse('start', 'Press Start first.');
    if ('done' in move && move.done === true) return void (state.done[seat] = true);
    return 'word' in move ? findWord(state, seat, move.word, ctx) : refuse('move', 'Send a word.');
  },
  wake(state, ctx) {
    giveBack(state, ctx);
    for (let seat = 0; seat < state.done.length; seat++) {
      if (!running(state, seat) || state.ends[seat]! > ctx.now) continue;
      state.done[seat] = true;
      ctx.note('alert', { seat }, [seat]);
    }
    plan(state, ctx);
  },
  over(state) {
    if (!state.done.every(Boolean)) return null;
    const scores = state.done.map((_, seat) => scoreOf(state, seat));
    if (state.goal !== null) {
      const points = `${scores[0]} ${scores[0] === 1 ? 'point' : 'points'}`;
      // The page adds how long it took to a goal that was met.
      return scores[0]! >= state.goal ? { winners: [0], reason: `Goal of ${state.goal} met with ${points}`, scores } : { winners: [], reason: `${points}, and the goal was ${state.goal}`, scores };
    }
    const best = Math.max(...scores);
    if (!best) return { winners: [], reason: 'Nobody has a word that counts', scores };
    const winners = scores.flatMap((score, seat) => (score === best ? [seat] : []));
    return winners.length === scores.length ? { winners: [], reason: 'Level on points', scores } : { winners, reason: 'Most points', scores };
  },
  view(state, seat) {
    const over = state.done.every(Boolean);
    const open = over || (seat === null ? state.begun.every(Boolean) : state.begun[seat]!);
    return {
      size: state.o.size,
      grid: open ? state.grid : null,
      gold: open ? state.gold : [],
      words: seat === null ? null : state.words[seat]!,
      counts: state.words.map((list) => list.length),
      begun: state.begun,
      done: state.done,
      after: seat !== null && running(state, seat) && state.due ? state.ends[seat]! - state.due : 0,
      goal: state.goal,
      end: over ? shown(state) : null,
    };
  },
  // Other words for the others, as many as they have; and another grid while it is face down.
  redeal(state, seat, rng) {
    const grid = state.begun[seat] ? state.grid : draw(state.o, rng);
    const gold = state.begun[seat] || !state.o.gold ? state.gold : gild(grid, state.o, rng);
    const all = [...wordsOf(grid, gold, state.o.shortest)].map(([word, points]) => ({ word, points }));
    return { ...state, grid, gold, words: state.words.map((list, n) => (n === seat ? list : rng.shuffle([...all]).slice(0, list.length))) };
  },
  bot(view, { seat, level, options: o, rng }) {
    if (!view.begun[seat]) return { start: true };
    // With a time it goes on until that is up, or stops at what it would find if someone else waits.
    const enough = view.words!.length >= FINDS[o.time]![level - 1]!;
    if (enough && (!o.time || view.done.some(Boolean))) return { done: true };
    const word = look(view, o, level, rng);
    return word ? { word } : { done: true };
  },
  pace(state, seat, level) {
    if (!state.begun[seat]) return 1200;
    // Whoever has finished should not wait long for a computer player.
    if (state.done.some(Boolean)) return 500;
    const mean = div((state.o.time || 240) * 1000, FINDS[state.o.time]![level - 1]!);
    // Now sooner, now later, and slower as the easy words are gone.
    const n = state.words[seat]!.length;
    return div(mean * (45 + ((n * 37 + seat * 23 + state.grid[n % state.grid.length]!.charCodeAt(0) * 7) % 70) + Math.min(40, n * 2)), 100);
  },
  // Everyone reads the list of moves, and words are secret until the end.
  say: () => '',
  undo: 'never',
  apart: () => true,
  daily: { best: 'highest' },
});
