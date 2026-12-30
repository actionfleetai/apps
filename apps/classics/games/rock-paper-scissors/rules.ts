// Everyone chooses a throw in secret, and all are shown at once. Two to six
// play: for points, one for every hand yours beats, or until one is left.
import { choice, defineGame, div, refuse, type Rng, type Values } from '../../kit/rules/index.ts';

export type Throw = 'rock' | 'paper' | 'scissors' | 'well' | 'leaf';
/** What a hand showed: 'late' is no throw in time, and loses to every throw. */
export type Shown = Throw | 'late';

/** The first three are the game everyone knows; with all five, each beats two and loses to two. */
const THROWS: Throw[] = ['rock', 'paper', 'scissors', 'well', 'leaf'];
const CHART: Record<Throw, Partial<Record<Throw, string>>> = {
  rock: { scissors: 'Rock blunts scissors', leaf: 'Rock presses leaf' },
  paper: { rock: 'Paper wraps rock', well: 'Paper covers well' },
  scissors: { paper: 'Scissors cut paper', leaf: 'Scissors snip leaf' },
  well: { rock: 'Rock falls into well', scissors: 'Scissors fall into well' },
  leaf: { well: 'Leaf floats on well', paper: 'Leaf outgrows paper' },
};
export const beats = (a: Shown, b: Shown): boolean => a !== 'late' && (b === 'late' || CHART[a][b] !== undefined);

const options = {
  throws: choice('Throws', [[3, 'Three'], [5, 'Five']], 3, 'Five adds well and leaf.'),
  goal: choice('First to', [[1, '1'], [2, '2'], [3, '3'], [5, '5'], [10, '10']], 2),
  many: choice('Three or more', [['points', 'Points'], ['stand', 'Last one standing']], 'points', 'A point for each hand you beat, or one for the last still in.'),
  shot: choice('Shot clock', [[0, 'Off'], [5, '5 s'], [10, '10 s'], [20, '20 s']], 0, 'How long the others have once someone has chosen.'),
};
type O = Values<typeof options>;

/** One throw of everybody's, by seat. */
export interface Round {
  /** null for whoever was out already. */
  shown: (Shown | null)[];
  /** How many hands each one beat. */
  beat: number[];
  /** Points won. */
  up: number[];
  /** Out from here on, until somebody has won. */
  out: boolean[];
}
export interface Shared {
  o: O;
  /** 'show': all have chosen, and everyone looks at the hands for a moment. */
  phase: 'choose' | 'show';
  points: number[];
  /** Who still throws; everyone but those out in the last one standing. */
  in: boolean[];
  rounds: Round[];
  winners: number[] | null;
}
interface State extends Shared {
  picks: (Throw | null)[];
}
export interface View extends Shared {
  /** Whose view it is; null for someone watching. */
  seat: number | null;
  /** Who has chosen. What they chose is told to nobody else. */
  chosen: boolean[];
  mine: Throw | null;
  /** What may be thrown, and what each of those beats, in words. */
  chart: { name: Throw; beats: { name: Throw; how: string }[] }[];
}

/** Long enough to count in and see who won. The hands stay on the table until the next choice. */
const SHOW_MS = 2900;
/** More hands take longer to read, and no row of past throws shows them again. */
const SHOW_MANY_MS = 4200;
/** Equal throws could go on for ever. Six in the last one standing need some 250 for ten wins. */
const MOST = 400;

const showFor = ({ points }: State): number => (points.length > 2 ? SHOW_MANY_MS : SHOW_MS);
const kinds = (o: O): Throw[] => THROWS.slice(0, o.throws);
const missing = (state: State): number[] => state.picks.flatMap((pick, seat) => (state.in[seat] && pick === null ? [seat] : []));

/** Compares the hands and counts. Those who have not chosen are late. */
function settle(state: State): void {
  const { o, points } = state;
  const stand = o.many === 'stand';
  const shown = state.picks.map((pick, seat) => (state.in[seat] ? (pick ?? 'late') : null));
  const wins = (a: Shown | null, b: Shown | null) => a !== null && b !== null && beats(a, b);
  const beat = shown.map((mine) => shown.filter((other) => wins(mine, other)).length);
  // A hand that is beaten and beats nobody goes out. With three kinds on the
  // table everyone beats someone and all stay; there is always a hand left.
  const out = shown.map((mine, seat) => !state.in[seat] || (stand && !beat[seat] && shown.some((other) => wins(other, mine))));
  const left = out.filter((gone) => !gone).length;
  const up = beat.map((many, seat) => (stand ? Number(left === 1 && !out[seat]) : many));
  up.forEach((more, seat) => (points[seat]! += more));
  state.in = out.map((gone) => left === 1 || !gone);
  state.rounds.push({ shown, beat, up, out });
  state.picks = state.picks.map(() => null);
  const top = Math.max(...points);
  const first = points.flatMap((have, seat) => (have === top ? [seat] : []));
  if (top >= o.goal && first.length === 1) state.winners = first;
  else if (state.rounds.length >= MOST) state.winners = first.length === points.length ? [] : first;
}

function reason({ o, points, rounds, winners }: State): string {
  if (Math.max(...points) < o.goal || winners!.length !== 1) return `${MOST} throws played`;
  if (points.length > 2 && o.many === 'stand') return o.goal === 1 ? 'Last one standing' : `Last one standing ${o.goal} times`;
  if (points.length > 2) {
    // One throw can bring several points, so the winner may have more than the goal.
    if (o.goal === 1) return 'Most hands beaten';
    const { up } = rounds.at(-1)!;
    const before = Math.max(...points.map((have, seat) => have - up[seat]!));
    return before < o.goal ? `First to ${o.goal}` : `Ahead after a tie at ${before}`;
  }
  if (o.goal > 1) return `First to ${o.goal}`;
  const [a, b] = rounds.at(-1)!.shown as [Shown, Shown];
  return a === 'late' || b === 'late' ? 'No throw in time' : (CHART[a][b] ?? CHART[b][a])!;
}

// ---------- the computer player ----------

/**
 * What a throw may depend on: habits that people have without knowing it. The
 * answer is a case to count by itself. One that is the name of a throw says
 * that this throw is to be expected, before there is anything to count.
 */
type Habit = (past: { shown: Shown; won: boolean }[], at: number, round: number) => string;
const HABITS: Habit[] = [
  () => '',
  (past, at) => `after ${past[at - 1]!.shown}`,
  // Most people throw again what won, and change what lost.
  (past, at) => `${past[at - 1]!.shown} ${past[at - 1]!.won}`,
  (past, at) => `${past[at - 2]?.shown} ${past[at - 1]!.shown}`,
];

/** For every round, and the one to come: how likely each throw of one seat was, by the habits that had told its throws until then. */
function foresee(rounds: Round[], seat: number, all: Throw[], habits: Habit[]): number[][] {
  const past = rounds.flatMap(({ shown, beat }, round) => (shown[seat] ? [{ shown: shown[seat], won: beat[seat]! > 0, round }] : []));
  const likely = Array.from({ length: rounds.length + 1 }, () => all.map(() => 0));
  for (const habit of habits) {
    const seen: Record<string, number[]> = {};
    let trust = 0;
    for (let at = 1; at <= past.length; at++) {
      const round = past[at]?.round ?? rounds.length;
      const kind = habit(past, at, round);
      const counts = (seen[kind] ??= all.map((name) => (name === kind ? 16 : 0)));
      if (trust > 0) counts.forEach((count, k) => (likely[round]![k]! += count * trust));
      if (at === past.length) break;
      const came = all.indexOf(past[at]!.shown as Throw);
      const most = Math.max(...counts);
      // Right by luck once in as many times as there are throws: only more than that counts.
      if (most > 0) trust += counts.indexOf(most) === came ? all.length - 1 : -1;
      // What came lately says more than what came long ago.
      counts.forEach((count, k) => (counts[k] = count - div(count, 4) + (k === came ? 16 : 0)));
    }
  }
  return likely;
}

/** The throws that do best against what is likely: all of them when nothing is known. */
function answers(likely: number[], all: Throw[]): Throw[] {
  const worth = all.map((mine) => likely.reduce((sum, chance, k) => sum + chance * (Number(beats(mine, all[k]!)) - Number(beats(all[k]!, mine))), 0));
  const best = Math.max(...worth);
  return all.filter((_, n) => worth[n] === best);
}

function think({ o, rounds, in: plays }: View, seat: number, level: number, rng: Rng): Throw {
  const all = kinds(o);
  const last = rounds.at(-1);
  if (level === 1) {
    // The commonest habits of a beginner, and so easy to see through.
    const again = last?.shown[seat];
    if (again && again !== 'late' && last.beat[seat] && rng.chance(3, 4)) return again;
    return rng.chance(1, 3) ? 'rock' : rng.pick(all);
  }
  if (rng.chance(1, level === 2 ? 2 : 7)) return rng.pick(all);
  const simple = HABITS.slice(0, 2);
  let habits = simple;
  if (level === 3) {
    // Someone who reads this seat's own habits throws what answers them.
    const read = foresee(rounds, seat, all, simple).map((likely) => answers(likely, all).join(' '));
    habits = [...HABITS, (_past, _at, round) => read[round]!];
  }
  const sum = all.map(() => 0);
  plays.forEach((still, other) => {
    if (still && other !== seat) foresee(rounds, other, all, habits).at(-1)!.forEach((chance, k) => (sum[k]! += chance));
  });
  return rng.pick(answers(sum, all));
}

export const game = defineGame<typeof options, State, Throw, View>({
  options,
  seats: [2, 6],
  hidden: true,
  setup: (o, seats) => ({ o, phase: 'choose', points: Array(seats).fill(0), in: Array(seats).fill(true), rounds: [], winners: null, picks: Array(seats).fill(null) }),
  turn: (state) => (state.phase === 'choose' && !state.winners ? missing(state) : []),
  moves: (state) => kinds(state.o),
  play(state, seat, move, ctx) {
    if (!kinds(state.o).includes(move)) return refuse('throw', 'That is not one of the throws.');
    state.picks[seat] = move;
    ctx.note('tap', { seat });
    if (missing(state).length) {
      // It starts with the first choice, and again with each one after, so
      // that there is time to pass one device round.
      if (state.o.shot) ctx.wake(state.o.shot * 1000);
      return;
    }
    settle(state);
    state.phase = 'show';
    ctx.wake(showFor(state));
  },
  wake(state, ctx) {
    if (state.phase === 'show') state.phase = 'choose';
    else {
      settle(state);
      state.phase = 'show';
      ctx.wake(showFor(state));
    }
  },
  over: (state) => state.winners && { winners: state.winners, reason: reason(state), scores: state.points },
  view: ({ picks, ...shared }, seat) => ({
    ...shared,
    seat,
    chosen: picks.map((pick) => pick !== null),
    mine: seat === null ? null : picks[seat]!,
    chart: kinds(shared.o).map((name) => ({ name, beats: kinds(shared.o).flatMap((other) => (beats(name, other) ? [{ name: other, how: CHART[name][other]! }] : [])) })),
  }),
  // Who has chosen is known; what they chose could be any throw.
  redeal: (state, seat, rng) => ({ ...state, picks: state.picks.map((pick, other) => (pick === null || other === seat ? pick : rng.pick(kinds(state.o)))) }),
  bot: (view, { seat, level, rng }) => think(view, seat, level, rng),
  pace: (state, seat) => 700 + ((state.rounds.length * 5 + seat * 7) % 6) * 260,
  // The list of moves is public, and written as each one chooses: what they
  // chose would be told too soon. The view shows the throws so far instead.
  say: () => '',
  // To take back a throw is to choose again, knowing the others.
  undo: 'never',
});
