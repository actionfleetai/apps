// The computer player of races. It counts steps, weighs what it could lose
// against the chance of the throw that would take it, and at Hard looks at
// every throw that may come next.
import { div, WIN, type Rng } from '../../rules/index.ts';
import { act, cloneOf, legal, overOf, planOf, standing, thrown, type Race } from './course.ts';
import { homeOf, placeOf, type Move, type Plan, type State } from './track.ts';

/** What the dice can do: every different throw with its weight, and the chance in a thousand to move a piece by n. */
interface Luck {
  throws: { faces: number[]; weight: number }[];
  all: number;
  by: number[];
  /** What a throw moves, in hundredths of a step. */
  mean: number;
  /** The chance in a thousand to bring a piece in. */
  enters: number;
}
let known: { plan: Plan; luck: Luck } | null = null;
function luckOf(plan: Plan): Luck {
  if (known?.plan === plan) return known.luck;
  const { dice } = plan;
  const throws = new Map<string, { faces: number[]; weight: number; numbers: number[] }>();
  let all = 0, total = 0, entering = 0;
  const count: number[] = [];
  const each = (faces: number[]): void => {
    if (faces.length < dice.count) {
      for (const face of dice.faces) each([...faces, face]);
      return;
    }
    const pips = dice.read(faces).filter((n) => n > 0);
    const sum = pips.reduce((a, b) => a + b, 0);
    const numbers = [...new Set([...pips, ...(plan.use === 'one' ? [] : [sum])])];
    all++;
    total += plan.use === 'one' ? Math.max(0, ...pips) : sum;
    if (pips.some((n) => !plan.enter || plan.enter(n)) || (plan.enterBySum && plan.enter?.(sum))) entering++;
    for (const n of numbers) count[n] = (count[n] ?? 0) + 1;
    const key = [...pips].sort((a, b) => a - b).join();
    const same = throws.get(key);
    if (same) same.weight++;
    else throws.set(key, { faces, weight: 1, numbers });
  };
  each([]);
  const luck: Luck = { throws: [...throws.values()], all, by: Array.from(count, (n) => div((n ?? 0) * 1000, all)), mean: div(total * 100, all), enters: div(entering * 1000, all) };
  known = { plan, luck };
  return luck;
}

/** The chance in a thousand that a piece on a place is hit before its next move. */
export function danger(race: Race, at: State, seat: number, place: number): number {
  const plan = planOf(race, at);
  if (place < 0 || plan.hits === false || plan.safe?.includes(place)) return 0;
  if ((plan.blocks ?? 'none') !== 'none' && standing(plan, at, place).filter((one) => at.sides[one.seat] === at.sides[seat]).length > 1) return 0;
  const luck = luckOf(plan);
  let escape = 1000;
  for (let rival = 0; rival < at.seats; rival++) {
    if (at.sides[rival] === at.sides[seat]) continue;
    const there = plan.paths[rival]!.indexOf(place) + 1;
    // No rival comes to its byways by counting on.
    if (!there || there > homeOf(plan, rival)) continue;
    const steps = at.steps[rival]!;
    for (let n = 0; n < steps.length; n++) {
      const step = steps[n]!;
      if (step >= there || steps.indexOf(step) !== n) continue;
      const chance = step === 0 && plan.enter ? (there === 1 ? luck.enters : 0) : (luck.by[there - step] ?? 0);
      escape = div(escape * (1000 - chance), 1000);
    }
  }
  return 1000 - escape;
}

/** How a seat stands, in hundredths of a step. */
function standOf(race: Race, at: State, seat: number, level: number): number {
  const plan = planOf(race, at);
  const luck = luckOf(plan);
  const home = homeOf(plan, seat);
  // Waiting costs the throws it takes to get in.
  const waits = plan.enter ? -Math.min(1500, div(luck.mean * 1000, Math.max(1, luck.enters)) - luck.mean) : 0;
  let sum = 0;
  for (const step of at.steps[seat]!) {
    if (step === home) sum += home * 100 + 600;
    else if (step === 0) sum += waits;
    else {
      const worth = step > home ? 0 : step * 100;
      sum += worth + 100;
      if (level > 1) sum -= race.risk ? race.risk(at, seat, step, luck.by) : div((worth + 300 - waits) * danger(race, at, seat, placeOf(plan, seat, step)), 1000);
    }
  }
  return sum + (race.likes?.(at, seat, level) ?? 0);
}

/** How the game stands for a side: its own standing, less that of the rival who is furthest. */
function worth(race: Race, at: State, me: number, level: number): number {
  const over = overOf(race, at);
  if (over) return over.winners.includes(me) ? WIN : -WIN;
  let mine = 0, best = -WIN, rest = 0;
  for (const side of new Set(at.sides)) {
    let sum = 0;
    for (let seat = 0; seat < at.seats; seat++) if (at.sides[seat] === side) sum += standOf(race, at, seat, level);
    if (side === at.sides[me]) mine = sum;
    else {
      if (sum > best) best = sum;
      rest += sum;
    }
  }
  // Whoever throws next has a throw more.
  const throws = at.rolling || at.again ? luckOf(planOf(race, at)).mean : 0;
  const mover = at.again || !at.rolling ? at.sides[at.turn] === at.sides[me] : at.turn === me;
  const others = new Set(at.sides).size - 1;
  return others ? mine * 2 - best - div(rest, others) + (mover ? throws : -throws) : mine + throws;
}

class Spent extends Error {}

/** The best move for the seat to play. */
export function think(race: Race, at: State, level: 1 | 2 | 3, rng: Rng, nodes = 5000): Move {
  const moves = legal(race, at);
  if (moves.length < 2 || (level === 1 && rng.chance(1, 2)) || (level === 2 && rng.chance(1, 12))) return rng.pick(moves);
  const me = at.turn;
  const luck = luckOf(planOf(race, at));
  const after = (from: State, move: Move): State => {
    const next = cloneOf(from);
    // Nothing plays by itself here but what has no choice.
    act(race, next, move);
    return next;
  };
  let left = nodes;
  /** What to expect for `me`, `deep` throws from now. */
  const expect = (now: State, deep: number): number => {
    if (left-- <= 0) throw new Spent();
    if (overOf(race, now) || (now.rolling && deep <= 0)) return worth(race, now, me, level);
    if (now.rolling) {
      let sum = 0;
      for (const { faces, weight } of luck.throws) {
        const next = cloneOf(now);
        thrown(race, next, faces);
        sum += weight * expect(next, deep - 1);
      }
      return div(sum, luck.all);
    }
    const ours = now.sides[now.turn] === now.sides[me];
    let best = ours ? -Infinity : Infinity;
    for (const move of legal(race, now)) {
      const found = expect(after(now, move), deep);
      if (ours ? found > best : found < best) best = found;
    }
    return best;
  };
  const tried = rng.shuffle([...moves]).map((move) => ({ move, next: after(at, move) }));
  const choose = (value: (next: State) => number): Move => tried.map(({ move, next }) => ({ move, value: value(next) })).reduce((best, one) => (one.value > best.value ? one : best)).move;
  let best = choose((next) => worth(race, next, me, level));
  // One throw deeper each time, for as long as it has positions left to look at.
  for (let deep = 0; level === 3 && deep <= 3; deep++) {
    try {
      best = choose((next) => expect(next, deep));
    } catch (error) {
      if (!(error instanceof Spent)) throw error;
      break;
    }
  }
  return best;
}
